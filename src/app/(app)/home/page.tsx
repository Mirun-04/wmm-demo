"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EVENT_FORMATS, EVENT_STAGES } from "@/lib/constants";
import { formatShortDate } from "@/lib/event-filters";
import { isTaskOverdue } from "@/lib/task-utils";
import {
  calculatePortfolioFinancials,
  formatINR,
  formatPct,
} from "@/mock/financials";
import { canViewFinancials } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import { ChartCard, CHART_TOOLTIP_STYLE } from "@/components/charts/chart-card";
import { InfoTip } from "@/components/shared/info-tip";
import { StatusPill, getRoleInfoId } from "@/components/shared/status-pill";
import { cn } from "@/lib/utils";

const TODAY_ISO = "2026-12-20";
const PLUS_7_ISO = "2026-12-27";
const PLUS_30_ISO = "2027-01-19";

// Tan, graphite, and gray palette ONLY (per SPEC.md Part 3)
const FORMAT_COLORS = ["#C49672", "#3A3C40", "#9A9A96"] as const;

export default function HomePage() {
  const router = useRouter();

  // Raw Zustand slices (never return new arrays/objects inside selectors)
  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const events = useWmmStore((s) => s.events);
  const tasks = useWmmStore((s) => s.tasks);
  const budgetLines = useWmmStore((s) => s.budgetLines);
  const closureRequests = useWmmStore((s) => s.closureRequests);
  const wipCheckedIds = useWmmStore((s) => s.wipCheckedIds);
  const toggleWipCheck = useWmmStore((s) => s.toggleWipCheck);
  const setScopeFilter = useWmmStore((s) => s.setScopeFilter);
  const clearScopeFilters = useWmmStore((s) => s.clearScopeFilters);

  const showFinancials = canViewFinancials(role);
  const effectiveUser = React.useMemo(
    () => users.find((u) => u.id === currentUserId) ?? users[0],
    [users, currentUserId]
  );

  const visibleEvents = React.useMemo(
    () =>
      role === "Approver"
        ? events.filter((e) => e.assigned_approver_ids.includes(effectiveUser.id))
        : events,
    [role, events, effectiveUser.id]
  );

  const visibleTasks = React.useMemo(() => {
    if (role !== "Approver") return tasks;
    const eventIds = new Set(visibleEvents.map((e) => e.id));
    return tasks.filter((t) => t.owner_id === effectiveUser.id || eventIds.has(t.event_id));
  }, [role, tasks, visibleEvents, effectiveUser.id]);

  const portfolio = React.useMemo(
    () =>
      calculatePortfolioFinancials(
        visibleEvents.map((e) => e.id),
        budgetLines
      ),
    [visibleEvents, budgetLines]
  );

  const executingNow = React.useMemo(
    () => visibleEvents.filter((e) => e.stage === "Live / Executing").length,
    [visibleEvents]
  );

  const blockedTasksCount = React.useMemo(
    () => visibleTasks.filter((t) => t.status === "Blocked").length,
    [visibleTasks]
  );

  const overdueTasksCount = React.useMemo(
    () =>
      visibleTasks.filter(
        (t) => t.status !== "Blocked" && isTaskOverdue(t, TODAY_ISO)
      ).length,
    [visibleTasks]
  );

  const overdueOrBlocked = overdueTasksCount + blockedTasksCount;

  // Stage funnel data
  const stageData = React.useMemo(
    () =>
      EVENT_STAGES.map((stage) => ({
        stage,
        count: visibleEvents.filter((e) => e.stage === stage).length,
        isLive: stage === "Live / Executing",
      })),
    [visibleEvents]
  );

  const stageXAxisMax = React.useMemo(
    () => Math.max(0, ...stageData.map((d) => d.count)) + 1,
    [stageData]
  );

  const stageXTicks = React.useMemo(
    () => Array.from({ length: stageXAxisMax + 1 }, (_, i) => i),
    [stageXAxisMax]
  );

  // Format donut data
  const formatData = React.useMemo(
    () =>
      EVENT_FORMATS.map((format, idx) => ({
        format,
        count: visibleEvents.filter((e) => e.format === format).length,
        color: FORMAT_COLORS[idx],
      })),
    [visibleEvents]
  );

  // Weekly WIP checklist
  const upcomingEvents = React.useMemo(
    () =>
      visibleEvents
        .filter(
          (e) =>
            e.stage !== "Completed" &&
            e.stage !== "Cancelled" &&
            e.start_date >= TODAY_ISO &&
            e.start_date <= PLUS_30_ISO
        )
        .sort((a, b) => a.start_date.localeCompare(b.start_date)),
    [visibleEvents]
  );

  const tasksDue7 = React.useMemo(
    () =>
      visibleTasks
        .filter(
          (t) =>
            t.status !== "Done" &&
            Boolean(t.due_date) &&
            t.due_date >= TODAY_ISO &&
            t.due_date <= PLUS_7_ISO
        )
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [visibleTasks]
  );

  const earlyCount = React.useMemo(
    () =>
      visibleEvents.filter(
        (e) => e.stage === "Lead / Brief" || e.stage === "Estimating"
      ).length,
    [visibleEvents]
  );

  const topFormat = React.useMemo(
    () => [...formatData].sort((a, b) => b.count - a.count)[0],
    [formatData]
  );

  // Pipeline counts (flat text row below hero)
  const pipelineCounts = React.useMemo(() => {
    const latestClosureByEvent = new Map<string, (typeof closureRequests)[number]>();
    for (const req of closureRequests) {
      const prev = latestClosureByEvent.get(req.event_id);
      if (!prev || req.created_at_utc > prev.created_at_utc) {
        latestClosureByEvent.set(req.event_id, req);
      }
    }
    return {
      confirmedPlanning: visibleEvents.filter((e) =>
        ["Confirmed", "Planning", "Ready to Execute"].includes(e.stage)
      ).length,
      completed: visibleEvents.filter((e) => e.stage === "Completed").length,
      onHold: visibleEvents.filter((e) => e.stage === "On Hold").length,
      rejected: visibleEvents.filter(
        (e) => latestClosureByEvent.get(e.id)?.status === "Rejected"
      ).length,
      virtual: visibleEvents.filter((e) => e.format === "Virtual").length,
      inPerson: visibleEvents.filter((e) => e.format === "In-person").length,
      hybrid: visibleEvents.filter((e) => e.format === "Hybrid").length,
    };
  }, [visibleEvents, closureRequests]);

  // Delivery controls (blocked task past due counts in both rows)
  const deliveryControls = React.useMemo(
    () => ({
      overdue: visibleTasks.filter((t) => isTaskOverdue(t, TODAY_ISO)).length,
      blocked: visibleTasks.filter((t) => t.status === "Blocked").length,
      due7: visibleTasks.filter(
        (t) =>
          t.status !== "Done" &&
          Boolean(t.due_date) &&
          t.due_date >= TODAY_ISO &&
          t.due_date <= PLUS_7_ISO
      ).length,
      pendingApprovals: visibleEvents.filter(
        (e) =>
          e.estimate_status !== "Approved" || e.po_sow_status !== "Received"
      ).length,
      pendingClosure: visibleEvents.filter(
        (e) => e.closure_status !== "Closed" && e.end_date < TODAY_ISO
      ).length,
    }),
    [visibleTasks, visibleEvents]
  );

  const navigateEventsStages = (stages: string[]) => {
    clearScopeFilters("events");
    setScopeFilter("events", { stagesOrStatuses: stages });
    router.push("/events");
  };

  const navigateEventsFormat = (format: (typeof EVENT_FORMATS)[number]) => {
    clearScopeFilters("events");
    setScopeFilter("events", { formats: [format] });
    router.push("/events");
  };

  const navigateTasksOverdue = () => {
    clearScopeFilters("tasks");
    setScopeFilter("tasks", { quickPill: "Overdue" });
    router.push("/tasks");
  };

  const navigateTasksBlocked = () => {
    clearScopeFilters("tasks");
    setScopeFilter("tasks", { quickPill: "Blocked" });
    router.push("/tasks");
  };

  const navigateTasksDue7 = () => {
    clearScopeFilters("tasks");
    setScopeFilter("tasks", {
      datePreset: "next-7",
      dateFrom: TODAY_ISO,
      dateTo: PLUS_7_ISO,
    });
    router.push("/tasks");
  };

  const handleStageClick = (stage: string) => {
    setScopeFilter("events", {
      stagesOrStatuses: [stage],
      quickPill: "All",
      search: "",
    });
    router.push("/events");
  };

  const handleFormatClick = (format: (typeof EVENT_FORMATS)[number]) => {
    setScopeFilter("events", {
      formats: [format],
      quickPill: "All",
      search: "",
    });
    router.push("/events");
  };

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">
            Portfolio · 15 Dec 2026 to 30 Apr 2027
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Dashboard
            </h1>
            <StatusPill
              label={role}
              tone="accent"
              infoId={getRoleInfoId(role)}
            />
          </div>
        </div>
      </div>

      {/* ONE hero figure (Gross Profit) + 3 quiet figures */}
      <section className="surface-raised p-6 md:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span>{showFinancials ? "Gross Profit" : "Assigned Events"}</span>
              <InfoTip id={showFinancials ? "gross-profit" : "role-approver"} />
            </div>
            <p className="tabular-nums-inr mt-1.5 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              {showFinancials ? formatINR(portfolio.gross_profit_inr) : visibleEvents.length}
            </p>
            {showFinancials ? (
              <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                <span>
                  Revenue: <strong className="text-foreground">{formatINR(portfolio.revenue_inr)}</strong>
                </span>
                <span aria-hidden="true">−</span>
                <span>
                  Actual cost: <strong className="text-foreground">{formatINR(portfolio.actual_cost_inr)}</strong>
                </span>
                <span aria-hidden="true">=</span>
                <span className="font-medium text-foreground">Gross Profit</span>
                <span aria-hidden="true">·</span>
                <span>
                  Budget: <strong className="text-foreground">{formatINR(portfolio.budget_inr)}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  Margin: <strong className="text-foreground">{formatPct(portfolio.margin_pct)}</strong>
                  <InfoTip id="margin-pct" />
                </span>
              </p>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                Financial values are removed for the Approver role.
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-6 border-t border-border pt-4 lg:border-l lg:border-t-0 lg:pl-7 lg:pt-0">
            <div>
              <p className="text-[11px] text-muted-foreground">Total Events</p>
              <p className="tabular-nums-inr mt-1 text-2xl font-bold text-foreground">
                {visibleEvents.length}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Executing Now</span>
                <InfoTip id="executing-now" />
              </div>
              <p className="tabular-nums-inr mt-1 text-2xl font-bold text-foreground">
                {executingNow}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Overdue / Blocked</span>
                <InfoTip id="overdue-blocked-tasks" align="right" />
              </div>
              <p className="tabular-nums-inr mt-1 text-2xl font-bold text-status-overdue-text">
                {overdueOrBlocked}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {overdueTasksCount} overdue · {blockedTasksCount} blocked
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Flat Pipeline text row (not cards) */}
      <div
        aria-label="Pipeline"
        className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border px-1 pb-3 text-xs text-muted-foreground"
      >
        <span className="font-heading text-[11px] font-semibold uppercase tracking-wider text-foreground">
          Pipeline
        </span>
        <button
          type="button"
          onClick={() =>
            navigateEventsStages(["Confirmed", "Planning", "Ready to Execute"])
          }
          className="hover:text-accent-text hover:underline"
        >
          Confirmed / Planning:{" "}
          <strong className="tabular-nums-inr text-foreground">
            {pipelineCounts.confirmedPlanning}
          </strong>
        </button>
        <button
          type="button"
          onClick={() => navigateEventsStages(["Completed"])}
          className="hover:text-accent-text hover:underline"
        >
          Completed:{" "}
          <strong className="tabular-nums-inr text-foreground">
            {pipelineCounts.completed}
          </strong>
        </button>
        <button
          type="button"
          onClick={() => navigateEventsStages(["On Hold"])}
          className="hover:text-accent-text hover:underline"
        >
          On Hold:{" "}
          <strong className="tabular-nums-inr text-foreground">
            {pipelineCounts.onHold}
          </strong>
        </button>
        <button
          type="button"
          onClick={() => {
            clearScopeFilters("events");
            router.push("/events?filter=rejected");
          }}
          className="hover:text-accent-text hover:underline"
        >
          Rejected:{" "}
          <strong className="tabular-nums-inr text-status-overdue-text">
            {pipelineCounts.rejected}
          </strong>
        </button>
        <span aria-hidden="true" className="hidden text-border sm:inline">
          |
        </span>
        <button
          type="button"
          onClick={() => navigateEventsFormat("Virtual")}
          className="hover:text-accent-text hover:underline"
        >
          Virtual:{" "}
          <strong className="tabular-nums-inr text-foreground">
            {pipelineCounts.virtual}
          </strong>
        </button>
        <button
          type="button"
          onClick={() => navigateEventsFormat("In-person")}
          className="hover:text-accent-text hover:underline"
        >
          In-person:{" "}
          <strong className="tabular-nums-inr text-foreground">
            {pipelineCounts.inPerson}
          </strong>
        </button>
        <button
          type="button"
          onClick={() => navigateEventsFormat("Hybrid")}
          className="hover:text-accent-text hover:underline"
        >
          Hybrid:{" "}
          <strong className="tabular-nums-inr text-foreground">
            {pipelineCounts.hybrid}
          </strong>
        </button>
      </div>

      {/* Stage funnel + Format donut */}
      <div className="grid gap-5 lg:grid-cols-12">
        <ChartCard
          title="Events by stage"
          takeaway={`${earlyCount} of ${visibleEvents.length} events are still in Lead / Brief or Estimating. Click any bar to filter Events.`}
          infoId="chart-stage-funnel"
          className="lg:col-span-8"
        >
          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stageData}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
              >
                <XAxis
                  type="number"
                  domain={[0, stageXAxisMax]}
                  ticks={stageXTicks}
                  allowDecimals={false}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="stage"
                  width={126}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(154,154,150,0.12)" }}
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(value) => [`${value} events`, "Count"]}
                />
                <Bar
                  dataKey="count"
                  radius={[0, 6, 6, 0]}
                  barSize={18}
                  cursor="pointer"
                  onClick={(entry) => {
                    const payload = entry?.payload as { stage?: string } | undefined;
                    if (payload?.stage) handleStageClick(payload.stage);
                  }}
                >
                  {stageData.map((item) => (
                    <Cell
                      key={item.stage}
                      fill={
                        item.isLive
                          ? "#C49672"
                          : item.stage === "Completed" || item.stage === "Cancelled"
                          ? "#9A9A96"
                          : "#3A3C40"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div
            aria-label="Events by stage color legend"
            className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-2.5 text-xs text-muted-foreground"
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-3 w-3 shrink-0 rounded-[4px]"
                style={{ backgroundColor: "#C49672" }}
                aria-hidden="true"
              />
              <span>Executing now</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-3 w-3 shrink-0 rounded-[4px]"
                style={{ backgroundColor: "#9A9A96" }}
                aria-hidden="true"
              />
              <span>Closed</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-3 w-3 shrink-0 rounded-[4px]"
                style={{ backgroundColor: "#3A3C40" }}
                aria-hidden="true"
              />
              <span>Other stages</span>
            </span>
          </div>
        </ChartCard>

        <ChartCard
          title="Format mix"
          takeaway={
            topFormat && visibleEvents.length > 0
              ? `${topFormat.format} leads with ${topFormat.count} of ${visibleEvents.length} events. Click a slice to filter.`
              : "Breakdown across event formats."
          }
          infoId="chart-format-donut"
          className="lg:col-span-4"
        >
          <div className="relative h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={formatData}
                  dataKey="count"
                  nameKey="format"
                  innerRadius={62}
                  outerRadius={90}
                  paddingAngle={2}
                  stroke="none"
                  cursor="pointer"
                  onClick={(entry) => {
                    if (entry?.format) {
                      handleFormatClick(entry.format as (typeof EVENT_FORMATS)[number]);
                    }
                  }}
                >
                  {formatData.map((item) => (
                    <Cell key={item.format} fill={item.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(value, name) => [`${value} events`, String(name)]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="tabular-nums-inr text-3xl font-bold text-foreground">
                {visibleEvents.length}
              </span>
              <span className="text-[11px] text-muted-foreground">events</span>
            </div>
          </div>

          <ul className="mt-2 divide-y divide-border text-xs">
            {formatData.map((item) => {
              const pct =
                visibleEvents.length > 0
                  ? Math.round((item.count / visibleEvents.length) * 100)
                  : 0;
              return (
                <li key={item.format}>
                  <button
                    type="button"
                    onClick={() => handleFormatClick(item.format)}
                    className="flex w-full items-center justify-between gap-2 py-2 text-left hover:text-accent-text"
                  >
                    <span className="inline-flex items-center gap-2 text-foreground">
                      <span
                        className="h-2.5 w-2.5 rounded-[3px]"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span>{item.format}</span>
                    </span>
                    <span className="tabular-nums-inr text-muted-foreground">
                      <strong className="text-foreground">{item.count}</strong> · {pct}%
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </ChartCard>
      </div>

      {/* Financial snapshot (removed for Approver) + Delivery controls */}
      <div className={cn("grid gap-5", showFinancials ? "lg:grid-cols-2" : "grid-cols-1")}>
        {showFinancials && (
          <section className="surface-raised p-5 md:p-6">
            <h2 className="font-heading text-base font-semibold text-foreground">
              Financial snapshot (₹)
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Portfolio totals rolled up from src/mock/financials.ts.
            </p>
            <dl className="mt-4 divide-y divide-border text-xs">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Approved Budget</dt>
                <dd className="tabular-nums-inr text-right font-semibold text-foreground">
                  {formatINR(portfolio.budget_inr)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Revenue</dt>
                <dd className="tabular-nums-inr text-right font-semibold text-foreground">
                  {formatINR(portfolio.revenue_inr)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Actual Cost</dt>
                <dd className="tabular-nums-inr text-right font-semibold text-foreground">
                  {formatINR(portfolio.actual_cost_inr)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="font-medium text-foreground">Gross Profit</dt>
                <dd className="tabular-nums-inr text-right text-sm font-bold text-foreground">
                  {formatINR(portfolio.gross_profit_inr)}
                </dd>
              </div>
            </dl>
          </section>
        )}

        <section className="surface-raised p-5 md:p-6">
          <div className="flex items-center gap-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              Delivery controls
            </h2>
            <InfoTip id="delivery-controls" />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Click any count to open the matching filtered list.
          </p>
          <dl className="mt-4 divide-y divide-border text-xs">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Overdue tasks</dt>
              <dd>
                <button
                  type="button"
                  onClick={navigateTasksOverdue}
                  className="tabular-nums-inr font-semibold text-status-overdue-text hover:underline"
                >
                  {deliveryControls.overdue}
                </button>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Blocked tasks</dt>
              <dd>
                <button
                  type="button"
                  onClick={navigateTasksBlocked}
                  className="tabular-nums-inr font-semibold text-status-overdue-text hover:underline"
                >
                  {deliveryControls.blocked}
                </button>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Tasks due in 7 days</dt>
              <dd>
                <button
                  type="button"
                  onClick={navigateTasksDue7}
                  className="tabular-nums-inr font-semibold text-foreground hover:text-accent-text hover:underline"
                >
                  {deliveryControls.due7}
                </button>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Pending approvals</dt>
              <dd>
                <button
                  type="button"
                  onClick={() => {
                    clearScopeFilters("events");
                    router.push("/events?filter=pending-approvals");
                  }}
                  className="tabular-nums-inr font-semibold text-foreground hover:text-accent-text hover:underline"
                >
                  {deliveryControls.pendingApprovals}
                </button>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Pending closure</dt>
              <dd>
                <button
                  type="button"
                  onClick={() => {
                    clearScopeFilters("events");
                    router.push("/events?filter=pending-closure");
                  }}
                  className="tabular-nums-inr font-semibold text-foreground hover:text-accent-text hover:underline"
                >
                  {deliveryControls.pendingClosure}
                </button>
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Weekly WIP checklist (checkable) */}
      <section className="surface-raised p-5 md:p-6">
        <div className="mb-4">
          <h2 className="font-heading text-base font-semibold text-foreground">
            Weekly WIP checklist
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {upcomingEvents.length} events starting in the next 30 days and {tasksDue7.length} tasks due in 7 days.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Events in the next 30 days</span>
              <InfoTip id="next-30-days" />
            </h3>
            {upcomingEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground">No upcoming events in the next 30 days.</p>
            ) : (
              <ul className="divide-y divide-border rounded-control border border-border">
                {upcomingEvents.map((ev) => {
                  const key = `wip-ev-${ev.id}`;
                  const checked = wipCheckedIds.includes(key);
                  return (
                    <li key={ev.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                      <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleWipCheck(key)}
                          className="h-4 w-4 shrink-0 accent-[#C49672]"
                        />
                        <Link
                          href={`/events/detail?id=${ev.id}`}
                          className={cn(
                            "truncate font-medium text-foreground hover:text-accent-text",
                            checked && "line-through text-muted-foreground"
                          )}
                        >
                          {ev.name}
                        </Link>
                      </label>
                      <span className="shrink-0 text-muted-foreground">
                        {formatShortDate(ev.start_date)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Tasks due in 7 days
            </h3>
            {tasksDue7.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tasks due in the next 7 days.</p>
            ) : (
              <ul className="divide-y divide-border rounded-control border border-border">
                {tasksDue7.map((t) => {
                  const key = `wip-tsk-${t.id}`;
                  const checked = wipCheckedIds.includes(key);
                  return (
                    <li key={t.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                      <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleWipCheck(key)}
                          className="h-4 w-4 shrink-0 accent-[#C49672]"
                        />
                        <Link
                          href="/tasks"
                          className={cn(
                            "truncate font-medium text-foreground hover:text-accent-text",
                            checked && "line-through text-muted-foreground"
                          )}
                        >
                          {t.title}
                        </Link>
                      </label>
                      <span className="shrink-0 text-muted-foreground">
                        {formatShortDate(t.due_date)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
