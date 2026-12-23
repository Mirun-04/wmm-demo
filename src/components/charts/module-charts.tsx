"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  calculateSpendByCategory,
  calculateTopVendorSpend,
  formatINR,
} from "@/mock/financials";
import { formatShortEventId } from "@/lib/event-code";
import { canViewFinancials } from "@/lib/rbac";
import { isTaskOverdue } from "@/lib/task-utils";
import type {
  BudgetLineRecord,
  EventFinancials,
  EventWithFinancials,
  RoleName,
  TaskRecord,
  UserProfile,
  VendorRecord,
} from "@/types";
import { ChartCard, CHART_TOOLTIP_STYLE } from "./chart-card";

const TODAY_ISO = "2026-12-20";
const PLUS_7_ISO = "2026-12-27";

// Neutral palette for non-status charts
const NEUTRAL_PALETTE = [
  "#C49672",
  "#3A3C40",
  "#6E7175",
  "#9A9A96",
  "#B5B4AE",
  "#55585E",
];

/* ── 1. EVENTS GROUPED BAR (Approved vs Actual vs Revenue) ───────────────── */

export function EventsGroupedBarChart({
  events,
  role,
  onSelectEventCode,
}: {
  events: EventWithFinancials[];
  role: RoleName;
  onSelectEventCode: (code: string) => void;
}) {
  const showFinancials = canViewFinancials(role);

  const data = React.useMemo(
    () =>
      events
        .filter((e) => e.financials)
        .map((e) => ({
          event_code: e.event_code,
          name: e.name,
          approved: e.financials?.budget_inr ?? 0,
          actual: e.financials?.actual_cost_inr ?? 0,
          revenue: e.financials?.revenue_inr ?? 0,
        })),
    [events]
  );

  if (!showFinancials || data.length === 0) return null;

  const minChartWidth = Math.max(520, data.length * 92);

  return (
    <ChartCard
      title="Budget vs actual vs revenue"
      takeaway="Compares approved cost, actual spend, and revenue per event. Click any bar to filter the list."
      infoId="chart-events-grouped"
    >
      <div className="w-full overflow-x-auto">
        <div className="h-[280px]" style={{ minWidth: `${minChartWidth}px` }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 16, left: 16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis
                dataKey="event_code"
                tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => formatShortEventId(String(v))}
              />
              <YAxis
                tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${Math.round(Number(v) / 100000)}L`}
              />
              <Tooltip
                contentStyle={CHART_TOOLTIP_STYLE}
                labelFormatter={(label, payload) => {
                  const p = payload?.[0]?.payload as { name?: string } | undefined;
                  return p?.name ? `${String(label)} · ${p.name}` : String(label);
                }}
                formatter={(value, name) => [formatINR(Number(value)), String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="approved"
                name="Approved Cost"
                fill="#3A3C40"
                radius={[4, 4, 0, 0]}
                cursor="pointer"
                onClick={(entry) => {
                  const p = entry?.payload as { event_code?: string } | undefined;
                  if (p?.event_code) onSelectEventCode(p.event_code);
                }}
              />
              <Bar
                dataKey="actual"
                name="Actual Cost"
                fill="#C49672"
                radius={[4, 4, 0, 0]}
                cursor="pointer"
                onClick={(entry) => {
                  const p = entry?.payload as { event_code?: string } | undefined;
                  if (p?.event_code) onSelectEventCode(p.event_code);
                }}
              />
              <Bar
                dataKey="revenue"
                name="Revenue"
                fill="#9A9A96"
                radius={[4, 4, 0, 0]}
                cursor="pointer"
                onClick={(entry) => {
                  const p = entry?.payload as { event_code?: string } | undefined;
                  if (p?.event_code) onSelectEventCode(p.event_code);
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </ChartCard>
  );
}

/* ── 2. TASKS STACKED BAR PER OWNER (status colors) ──────────────────────── */

export function TasksOwnerStackedChart({
  tasks,
  users,
  onSelectOwnerId,
}: {
  tasks: TaskRecord[];
  users: UserProfile[];
  onSelectOwnerId: (ownerId: string) => void;
}) {
  const data = React.useMemo(() => {
    const ownerMap = new Map<
      string,
      {
        owner_id: string;
        owner: string;
        onTrack: number;
        due7: number;
        overdue: number;
        blocked: number;
      }
    >();
    const userById = new Map(users.map((u) => [u.id, u.full_name]));

    for (const t of tasks) {
      const row = ownerMap.get(t.owner_id) ?? {
        owner_id: t.owner_id,
        owner: userById.get(t.owner_id) ?? "Unassigned",
        onTrack: 0,
        due7: 0,
        overdue: 0,
        blocked: 0,
      };
      if (t.status === "Blocked") row.blocked += 1;
      else if (isTaskOverdue(t, TODAY_ISO)) row.overdue += 1;
      else if (
        t.status !== "Done" &&
        Boolean(t.due_date) &&
        t.due_date >= TODAY_ISO &&
        t.due_date <= PLUS_7_ISO
      ) {
        row.due7 += 1;
      } else {
        row.onTrack += 1;
      }
      ownerMap.set(t.owner_id, row);
    }

    return Array.from(ownerMap.values()).sort(
      (a, b) =>
        b.onTrack + b.due7 + b.overdue + b.blocked -
        (a.onTrack + a.due7 + a.overdue + a.blocked)
    );
  }, [tasks, users]);

  if (data.length === 0) return null;

  return (
    <ChartCard
      title="Workload by owner"
      takeaway="Shows task counts by status per owner. Click any bar to filter Tasks by owner."
      infoId="chart-tasks-owner"
    >
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 12, bottom: 4 }}>
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fill: "var(--text-muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="owner"
              width={110}
              tick={{ fill: "var(--text-muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar
              dataKey="onTrack"
              name="On Track"
              stackId="a"
              fill="#5A8C78"
              cursor="pointer"
              onClick={(entry) => {
                const p = entry?.payload as { owner_id?: string } | undefined;
                if (p?.owner_id) onSelectOwnerId(p.owner_id);
              }}
            />
            <Bar
              dataKey="due7"
              name="Due in 7 days"
              stackId="a"
              fill="#D4A24C"
              cursor="pointer"
              onClick={(entry) => {
                const p = entry?.payload as { owner_id?: string } | undefined;
                if (p?.owner_id) onSelectOwnerId(p.owner_id);
              }}
            />
            <Bar
              dataKey="overdue"
              name="Overdue"
              stackId="a"
              fill="#A85C4A"
              cursor="pointer"
              onClick={(entry) => {
                const p = entry?.payload as { owner_id?: string } | undefined;
                if (p?.owner_id) onSelectOwnerId(p.owner_id);
              }}
            />
            <Bar
              dataKey="blocked"
              name="Blocked"
              stackId="a"
              fill="#3A3C40"
              radius={[0, 4, 4, 0]}
              cursor="pointer"
              onClick={(entry) => {
                const p = entry?.payload as { owner_id?: string } | undefined;
                if (p?.owner_id) onSelectOwnerId(p.owner_id);
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/* ── 3. BUDGET WATERFALL + SPEND BY CATEGORY DONUT ───────────────────────── */

export function BudgetChartsGrid({
  financials,
  budgetLines,
  onSelectCategory,
}: {
  financials: EventFinancials;
  budgetLines: BudgetLineRecord[];
  onSelectCategory: (category: string) => void;
}) {
  const waterfallData = React.useMemo(() => {
    const rev = financials.revenue_inr;
    const cost = financials.actual_cost_inr;
    const gp = financials.gross_profit_inr;
    const costBase = Math.max(0, rev - cost);
    return [
      {
        label: "Revenue",
        base: 0,
        value: rev,
        displayAmount: rev,
        fill: "#3A3C40",
      },
      {
        label: "Approved Budget",
        base: 0,
        value: financials.budget_inr,
        displayAmount: financials.budget_inr,
        fill: "#9A9A96",
      },
      {
        label: "Actual Cost",
        base: gp >= 0 ? costBase : 0,
        value: cost,
        displayAmount: cost,
        fill: "#6E7175",
      },
      {
        label: "Gross Profit",
        base: 0,
        value: Math.max(0, gp),
        displayAmount: gp,
        fill: "#C49672",
      },
    ];
  }, [financials]);

  const categoryData = React.useMemo(
    () => calculateSpendByCategory(budgetLines),
    [budgetLines]
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Budget waterfall"
        takeaway="Walks from revenue down by actual cost to gross profit, alongside approved budget."
        infoId="chart-budget-waterfall"
      >
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={waterfallData} margin={{ top: 8, right: 16, left: 16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${Math.round(Number(v) / 100000)}L`}
              />
              <Tooltip
                contentStyle={CHART_TOOLTIP_STYLE}
                formatter={(_value, name, props) => {
                  if (name === "base") return [null, null];
                  const p = props?.payload as { displayAmount?: number } | undefined;
                  return [formatINR(p?.displayAmount ?? 0), "Amount"];
                }}
              />
              <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
              <Bar dataKey="value" stackId="wf" radius={[6, 6, 0, 0]} barSize={38}>
                {waterfallData.map((item) => (
                  <Cell key={item.label} fill={item.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard
        title="Spend by category"
        takeaway="Shares actual cost across categories. Click a slice or legend item to filter Budget."
        infoId="chart-spend-category"
      >
        <div className="grid items-center gap-3 sm:grid-cols-2">
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  dataKey="actual_inr"
                  nameKey="category"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                  stroke="none"
                  cursor="pointer"
                  onClick={(entry) => {
                    const p = entry?.payload as { category?: string } | undefined;
                    if (p?.category) onSelectCategory(p.category);
                  }}
                >
                  {categoryData.map((item, idx) => (
                    <Cell
                      key={item.category}
                      fill={NEUTRAL_PALETTE[idx % NEUTRAL_PALETTE.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(v, name) => [formatINR(Number(v)), String(name)]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="max-h-[220px] divide-y divide-border overflow-y-auto text-xs">
            {categoryData.map((item, idx) => (
              <li key={item.category}>
                <button
                  type="button"
                  onClick={() => onSelectCategory(item.category)}
                  className="flex w-full items-center justify-between gap-2 py-1.5 text-left hover:text-accent-text"
                >
                  <span className="inline-flex min-w-0 items-center gap-2 text-foreground">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                      style={{
                        backgroundColor: NEUTRAL_PALETTE[idx % NEUTRAL_PALETTE.length],
                      }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.category}</span>
                  </span>
                  <span className="tabular-nums-inr shrink-0 text-muted-foreground">
                    {formatINR(item.actual_inr)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </ChartCard>
    </div>
  );
}

/* ── 4. VENDORS TOP-SPEND BAR ────────────────────────────────────────────── */

export function VendorsTopSpendBar({
  budgetLines,
  vendors,
  role,
  onSelectVendorName,
}: {
  budgetLines: BudgetLineRecord[];
  vendors: VendorRecord[];
  role: RoleName;
  onSelectVendorName: (vendorName: string) => void;
}) {
  const showFinancials = canViewFinancials(role);
  const data = React.useMemo(
    () => calculateTopVendorSpend(budgetLines, vendors),
    [budgetLines, vendors]
  );

  if (!showFinancials || data.length === 0) return null;

  return (
    <ChartCard
      title="Top vendor spend"
      takeaway="Ranks vendors by actual invoiced cost. Click a bar to filter Vendors."
      infoId="chart-vendors-spend"
    >
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 16, bottom: 4 }}>
            <XAxis
              type="number"
              tick={{ fill: "var(--text-muted)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${Math.round(Number(v) / 100000)}L`}
            />
            <YAxis
              type="category"
              dataKey="vendor_name"
              width={140}
              tick={{ fill: "var(--text-muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={CHART_TOOLTIP_STYLE}
              formatter={(v) => [formatINR(Number(v)), "Actual spend"]}
            />
            <Bar
              dataKey="actual_inr"
              fill="#C49672"
              radius={[0, 6, 6, 0]}
              barSize={18}
              cursor="pointer"
              onClick={(entry) => {
                const p = entry?.payload as { vendor_name?: string } | undefined;
                if (p?.vendor_name) onSelectVendorName(p.vendor_name);
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
