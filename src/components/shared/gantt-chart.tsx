"use client";

import * as React from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

export type GanttScale = "week" | "month" | "quarter";

export type GanttColorKey = "on-track" | "due-soon" | "overdue" | "muted";

export interface GanttTooltipField {
  label: string;
  value: string;
  emphasis?: boolean;
}

export interface GanttTooltipData {
  code?: string;
  title: string;
  subtitle?: string;
  fields: GanttTooltipField[];
}

export interface GanttRow {
  id: string;
  title: string;
  subtitle: string;
  start: string | null | undefined; // YYYY-MM-DD
  end: string | null | undefined; // YYYY-MM-DD
  colorKey: GanttColorKey;
  /** Label shown inside the bar when it fits (e.g. "WMM-2026-001 · Dealer Summit"). */
  barLabel: string;
  /** Short date range (e.g. "8–10 Jan") shown next to narrow bars & diamond milestones. */
  dateRangeLabel?: string;
  /** Optional rich hover/focus card content. */
  tooltip?: GanttTooltipData;
  /** Optional predecessor row IDs (for Tasks Gantt dependency arrows). */
  dependencies?: string[];
}

export interface GanttLegendItem {
  key: GanttColorKey;
  label: string;
}

export interface GanttChartProps {
  rows: GanttRow[];
  scale?: GanttScale;
  onScaleChange?: (scale: GanttScale) => void;
  onBarClick?: (row: GanttRow) => void;
  todayIso?: string;
  legendItems?: GanttLegendItem[];
  showDependencies?: boolean;
  leftColumnTitle?: string;
  className?: string;
}

const SCALE_PX_PER_DAY: Record<GanttScale, number> = {
  week: 44,
  month: 18,
  quarter: 6,
};

const BAR_COLORS: Record<GanttColorKey, { bg: string; text: string }> = {
  "on-track": { bg: "#5A8C78", text: "#F6F5F1" },
  "due-soon": { bg: "#D4A24C", text: "#1F2433" },
  overdue: { bg: "#A85C4A", text: "#F6F5F1" },
  muted: { bg: "#6E7175", text: "#F6F5F1" },
};

const DEFAULT_LEGEND: GanttLegendItem[] = [
  { key: "on-track", label: "On track" },
  { key: "due-soon", label: "Due soon" },
  { key: "overdue", label: "Overdue" },
  { key: "muted", label: "Completed / Cancelled" },
];

const ROW_HEIGHT = 60;
const BAR_HEIGHT = 26;
const MIN_BAR_WIDTH = 12;
const DAY_MS = 1000 * 60 * 60 * 24;

function parseIsoDay(iso: string | null | undefined): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / DAY_MS);
}

function dayToDate(epochDay: number): Date {
  return new Date(epochDay * DAY_MS);
}

function formatMonthLabel(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function formatDayMonth(epochDay: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dayToDate(epochDay));
}

function formatCompactDateRange(startDay: number, endDay: number): string {
  const s = dayToDate(startDay);
  const e = dayToDate(endDay);
  const sm = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(s);
  const em = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(e);
  if (startDay === endDay) {
    return `${s.getUTCDate()} ${sm}`;
  }
  if (
    s.getUTCFullYear() === e.getUTCFullYear() &&
    s.getUTCMonth() === e.getUTCMonth()
  ) {
    return `${s.getUTCDate()}–${e.getUTCDate()} ${sm}`;
  }
  return `${s.getUTCDate()} ${sm}–${e.getUTCDate()} ${em}`;
}

export const GanttChart = React.memo(function GanttChart({
  rows,
  scale: controlledScale,
  onScaleChange,
  onBarClick,
  todayIso = "2026-12-20",
  legendItems = DEFAULT_LEGEND,
  showDependencies = false,
  leftColumnTitle = "Item",
  className,
}: GanttChartProps) {
  const [internalScale, setInternalScale] = React.useState<GanttScale>("month");
  const scale = controlledScale ?? internalScale;
  const setScale = (next: GanttScale) => {
    if (onScaleChange) onScaleChange(next);
    else setInternalScale(next);
  };

  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = React.useState<{
    row: GanttRow;
    rect: DOMRect;
  } | null>(null);

  const pxPerDay = SCALE_PX_PER_DAY[scale];
  const todayDay = parseIsoDay(todayIso) ?? parseIsoDay("2026-12-20")!;

  // Compute timeline bounds dynamically so EVERY row (including newly added events) is visible
  const timeline = React.useMemo(() => {
    let minDay = todayDay - 10;
    let maxDay = todayDay + 140;

    for (const r of rows) {
      const s = parseIsoDay(r.start);
      const e = parseIsoDay(r.end);
      if (s !== null) {
        if (s - 7 < minDay) minDay = s - 7;
        if (s + 14 > maxDay) maxDay = s + 14;
      }
      if (e !== null) {
        if (e + 14 > maxDay) maxDay = e + 14;
      }
    }

    // Snap minDay back to Monday for clean week grid lines
    const minDate = dayToDate(minDay);
    const dow = minDate.getUTCDay();
    const diffToMon = dow === 0 ? 6 : dow - 1;
    minDay -= diffToMon;

    const totalDays = Math.max(14, maxDay - minDay + 1);
    const totalWidthPx = totalDays * pxPerDay;

    // Months header blocks
    const months: { key: string; label: string; leftPx: number; widthPx: number }[] = [];
    let cursor = minDay;
    while (cursor <= minDay + totalDays - 1) {
      const d = dayToDate(cursor);
      const year = d.getUTCFullYear();
      const month = d.getUTCMonth();
      const nextMonthFirst = Math.floor(Date.UTC(year, month + 1, 1) / DAY_MS);
      const blockEnd = Math.min(minDay + totalDays - 1, nextMonthFirst - 1);
      months.push({
        key: `${year}-${month}`,
        label: formatMonthLabel(d),
        leftPx: (cursor - minDay) * pxPerDay,
        widthPx: (blockEnd - cursor + 1) * pxPerDay,
      });
      cursor = blockEnd + 1;
    }

    // Week start lines & labels (always aligned to Monday)
    const weeks: { day: number; label: string; leftPx: number; widthPx: number }[] = [];
    for (let d = minDay; d <= minDay + totalDays - 1; d += 7) {
      const endOfWeek = Math.min(d + 6, minDay + totalDays - 1);
      weeks.push({
        day: d,
        label: formatDayMonth(d),
        leftPx: (d - minDay) * pxPerDay,
        widthPx: (endOfWeek - d + 1) * pxPerDay,
      });
    }

    // Day ticks (Week scale only)
    const days: { day: number; label: string; leftPx: number; isWeekend: boolean }[] = [];
    if (scale === "week") {
      for (let d = minDay; d <= minDay + totalDays - 1; d += 1) {
        const dt = dayToDate(d);
        const wd = dt.getUTCDay();
        days.push({
          day: d,
          label: String(dt.getUTCDate()),
          leftPx: (d - minDay) * pxPerDay,
          isWeekend: wd === 0 || wd === 6,
        });
      }
    }

    // Weekend shading bands (Sat + Sun merged into 1 band)
    const weekends: { key: number; leftPx: number; widthPx: number }[] = [];
    for (let d = minDay; d <= minDay + totalDays - 1; d += 1) {
      const wd = dayToDate(d).getUTCDay();
      if (wd === 6) {
        const endW = Math.min(d + 1, minDay + totalDays - 1);
        weekends.push({
          key: d,
          leftPx: (d - minDay) * pxPerDay,
          widthPx: (endW - d + 1) * pxPerDay,
        });
      }
    }

    const todayLeftPx = (todayDay - minDay) * pxPerDay;

    return {
      minDay,
      totalDays,
      totalWidthPx,
      months,
      weeks,
      days,
      weekends,
      todayLeftPx,
    };
  }, [rows, pxPerDay, todayDay, scale]);

  // Pre-compute row bar geometry with useMemo
  const computedRows = React.useMemo(() => {
    return rows.map((row, index) => {
      const s = parseIsoDay(row.start);
      const e = parseIsoDay(row.end);
      if (s === null || e === null || e < s) {
        return {
          row,
          index,
          valid: false as const,
          isMilestone: false,
          leftPx: 0,
          widthPx: 0,
          fitsInside: false,
          rangeLabel: "",
        };
      }
      const isMilestone = s === e;
      const leftPx = (s - timeline.minDay) * pxPerDay;
      const rawWidth = (e - s + 1) * pxPerDay;
      const widthPx = Math.max(MIN_BAR_WIDTH, rawWidth);
      const fitsInside =
        !isMilestone &&
        widthPx >= Math.max(120, Math.min(row.barLabel.length, 28) * 6.8 + 22);
      const rangeLabel = row.dateRangeLabel ?? formatCompactDateRange(s, e);
      return {
        row,
        index,
        valid: true as const,
        isMilestone,
        leftPx,
        widthPx,
        fitsInside,
        rangeLabel,
      };
    });
  }, [rows, timeline.minDay, pxPerDay]);

  // Optional SVG dependency arrows (for Tasks Gantt reuse)
  const dependencyPaths = React.useMemo(() => {
    if (!showDependencies) return [];
    const byId = new Map(computedRows.map((c) => [c.row.id, c]));
    const paths: { key: string; d: string }[] = [];
    for (const item of computedRows) {
      if (!item.valid || !item.row.dependencies?.length) continue;
      for (const depId of item.row.dependencies) {
        const pred = byId.get(depId);
        if (!pred || !pred.valid) continue;
        const x1 = pred.leftPx + (pred.isMilestone ? 8 : pred.widthPx);
        const y1 = pred.index * ROW_HEIGHT + ROW_HEIGHT / 2;
        const x2 = item.leftPx;
        const y2 = item.index * ROW_HEIGHT + ROW_HEIGHT / 2;
        const midX = Math.max(x1 + 12, (x1 + x2) / 2);
        paths.push({
          key: `${depId}-${item.row.id}`,
          d: `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`,
        });
      }
    }
    return paths;
  }, [computedRows, showDependencies]);

  const scrollToToday = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    // Place Today ~1 week from the left edge of the timeline area
    const target = Math.max(0, timeline.todayLeftPx - 7 * pxPerDay);
    el.scrollLeft = target;
  }, [timeline.todayLeftPx, pxPerDay]);

  // Scroll to Today on initial load and when scale changes
  React.useEffect(() => {
    scrollToToday();
  }, [scrollToToday]);

  const todayPillText = `Today - ${formatDayMonth(todayDay)}`;

  // Compute safe viewport-clamped tooltip position
  const tooltipStyle = React.useMemo<React.CSSProperties | undefined>(() => {
    if (!hovered || typeof window === "undefined") return undefined;
    const width = 272;
    const estHeight = 200;
    const margin = 12;
    let left = hovered.rect.left;
    if (left + width > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - width - margin);
    }
    if (left < margin) left = margin;

    let top = hovered.rect.bottom + 8;
    if (top + estHeight > window.innerHeight - margin) {
      top = Math.max(margin, hovered.rect.top - estHeight - 8);
    }
    return { position: "fixed", left, top, width, zIndex: 60 };
  }, [hovered]);

  return (
    <div className={cn("space-y-3", className)}>
      {/* Toolbar above chart: Legend + Scale segmented control + Jump to Today */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          aria-label="Gantt color legend"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
        >
          {legendItems.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span
                className="h-3 w-3 shrink-0 rounded-[4px]"
                style={{ backgroundColor: BAR_COLORS[item.key].bg }}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px] bg-accent"
              aria-hidden="true"
            />
            <span>1-day milestone</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={scrollToToday}
            className="surface-raised-sm soft-press inline-flex h-9 items-center gap-1.5 px-3 text-xs font-medium text-foreground"
          >
            <CalendarDays className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
            <span>Jump to Today</span>
          </button>

          <div
            role="group"
            aria-label="Timeline scale"
            className="surface-inset-sm inline-flex h-9 items-center gap-0.5 p-0.5"
          >
            {(
              [
                { id: "week", label: "Week" },
                { id: "month", label: "Month" },
                { id: "quarter", label: "Quarter" },
              ] as const
            ).map((opt) => {
              const active = scale === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setScale(opt.id)}
                  className={cn(
                    "h-8 rounded-sm px-2.5 text-xs font-medium",
                    active
                      ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable Gantt surface — scrolls horizontally inside its own container only */}
      <div className="surface-raised overflow-hidden p-1">
        <div
          ref={scrollRef}
          className="max-h-[70vh] overflow-x-auto overflow-y-auto rounded-[12px] border border-border/70 bg-card"
        >
          <div className="flex min-w-max flex-col">
            {/* Two-row sticky header */}
            <div className="sticky top-0 z-30 flex border-b border-border bg-card">
              {/* Top-left pinned corner */}
              <div className="sticky left-0 z-40 flex w-[144px] shrink-0 items-end border-r border-border bg-card px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground md:w-[240px] md:px-4">
                {leftColumnTitle}
              </div>

              {/* Right header rows */}
              <div
                style={{ width: timeline.totalWidthPx }}
                className="relative shrink-0"
              >
                {/* Row 1: Month names */}
                <div className="relative h-7 border-b border-border">
                  {timeline.months.map((m) => (
                    <div
                      key={m.key}
                      style={{ left: m.leftPx, width: m.widthPx }}
                      className="absolute top-0 flex h-full items-center overflow-hidden border-r border-border px-2 text-[11px] font-semibold text-foreground"
                    >
                      <span className="truncate">{m.label}</span>
                    </div>
                  ))}
                </div>

                {/* Row 2: Day numbers (Week) OR Week start dates (Month / Quarter) */}
                <div className="relative h-7">
                  {scale === "week"
                    ? timeline.days.map((d) => (
                        <div
                          key={d.day}
                          style={{ left: d.leftPx, width: pxPerDay }}
                          className={cn(
                            "absolute top-0 flex h-full items-center justify-center border-r border-border/50 text-[10px] font-medium",
                            d.isWeekend
                              ? "bg-foreground/[0.04] text-muted-foreground"
                              : "text-muted-foreground"
                          )}
                        >
                          {d.label}
                        </div>
                      ))
                    : timeline.weeks.map((w) => (
                        <div
                          key={w.day}
                          style={{ left: w.leftPx, width: w.widthPx }}
                          className="absolute top-0 flex h-full items-center overflow-hidden border-r border-border/60 px-1.5 text-[10px] font-medium text-muted-foreground"
                        >
                          <span className="truncate">{w.label}</span>
                        </div>
                      ))}

                  {/* Today pill anchored cleanly on the top header row */}
                  <div
                    style={{ left: timeline.todayLeftPx }}
                    className="pointer-events-none absolute -top-6 z-40 -translate-x-1/2"
                  >
                    <span className="inline-block whitespace-nowrap rounded-full bg-accent px-2 py-0.5 text-[9px] font-bold text-accent-foreground">
                      {todayPillText}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Body rows */}
            <div className="relative flex flex-col">
              {/* Background grid overlay for the timeline half */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-[144px] top-0 z-0 md:left-[240px]"
                style={{ width: timeline.totalWidthPx }}
              >
                {/* Weekend shading */}
                {timeline.weekends.map((wk) => (
                  <div
                    key={wk.key}
                    style={{ left: wk.leftPx, width: wk.widthPx }}
                    className="absolute bottom-0 top-0 bg-foreground/[0.025]"
                  />
                ))}

                {/* Evenly spaced vertical grid lines (per day in Week, per week in Month/Quarter) */}
                {scale === "week"
                  ? timeline.days.map((d) => (
                      <div
                        key={d.day}
                        style={{ left: d.leftPx }}
                        className="absolute bottom-0 top-0 border-l border-border/50"
                      />
                    ))
                  : timeline.weeks.map((w) => (
                      <div
                        key={w.day}
                        style={{ left: w.leftPx }}
                        className="absolute bottom-0 top-0 border-l border-border/55"
                      />
                    ))}

                {/* Thin Today vertical line (behind bars & text so it never blocks labels) */}
                <div
                  style={{ left: timeline.todayLeftPx }}
                  className="absolute bottom-0 top-0 z-0 w-[1.5px] bg-accent/85"
                />

                {/* Optional SVG dependency arrows */}
                {showDependencies && dependencyPaths.length > 0 && (
                  <svg
                    width={timeline.totalWidthPx}
                    height={computedRows.length * ROW_HEIGHT}
                    className="absolute inset-0 z-0"
                  >
                    <defs>
                      <marker
                        id="gantt-arrow"
                        markerWidth="6"
                        markerHeight="6"
                        refX="5"
                        refY="3"
                        orient="auto"
                      >
                        <path d="M0,0 L6,3 L0,6 Z" fill="var(--text-muted)" />
                      </marker>
                    </defs>
                    {dependencyPaths.map((p) => (
                      <path
                        key={p.key}
                        d={p.d}
                        fill="none"
                        stroke="var(--text-muted)"
                        strokeWidth={1.25}
                        markerEnd="url(#gantt-arrow)"
                      />
                    ))}
                  </svg>
                )}
              </div>

              {/* Rows */}
              {computedRows.map((item) => {
                const { row } = item;
                const colors = BAR_COLORS[row.colorKey];
                const compactSubtitle = item.rangeLabel
                  ? item.rangeLabel
                  : row.subtitle.split("·").slice(0, 2).join("·").trim();

                return (
                  <div
                    key={row.id}
                    style={{ height: ROW_HEIGHT }}
                    className="flex items-stretch border-b border-border/70 last:border-b-0"
                  >
                    {/* Compact sticky left cell */}
                    <div className="sticky left-0 z-20 flex w-[144px] shrink-0 flex-col justify-center border-r border-border bg-card px-3 md:w-[240px] md:px-4">
                      <button
                        type="button"
                        onClick={() => onBarClick?.(row)}
                        className="truncate text-left font-heading text-xs font-semibold text-foreground hover:text-accent-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {row.title}
                      </button>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {compactSubtitle}
                      </p>
                    </div>

                    {/* Timeline cell */}
                    <div
                      style={{ width: timeline.totalWidthPx }}
                      className="relative shrink-0"
                    >
                      {!item.valid ? (
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs italic text-muted-foreground">
                          No dates set
                        </span>
                      ) : item.isMilestone ? (
                        <div
                          style={{ left: item.leftPx + pxPerDay / 2 }}
                          className="absolute top-1/2 z-10 flex -translate-y-1/2 items-center"
                        >
                          <button
                            type="button"
                            aria-label={`${row.title} (${item.rangeLabel})`}
                            onClick={() => onBarClick?.(row)}
                            onMouseEnter={(e) =>
                              setHovered({
                                row,
                                rect: e.currentTarget.getBoundingClientRect(),
                              })
                            }
                            onMouseLeave={() => setHovered(null)}
                            onFocus={(e) =>
                              setHovered({
                                row,
                                rect: e.currentTarget.getBoundingClientRect(),
                              })
                            }
                            onBlur={() => setHovered(null)}
                            style={{ backgroundColor: colors.bg }}
                            className="h-4 w-4 shrink-0 -translate-x-1/2 rotate-45 rounded-[3px] transition-opacity duration-100 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                          />
                        </div>
                      ) : (
                        <div
                          style={{ left: item.leftPx }}
                          className="absolute top-1/2 z-10 flex -translate-y-1/2 items-center"
                        >
                          <button
                            type="button"
                            aria-label={`${row.barLabel} (${item.rangeLabel})`}
                            onClick={() => onBarClick?.(row)}
                            onMouseEnter={(e) =>
                              setHovered({
                                row,
                                rect: e.currentTarget.getBoundingClientRect(),
                              })
                            }
                            onMouseLeave={() => setHovered(null)}
                            onFocus={(e) =>
                              setHovered({
                                row,
                                rect: e.currentTarget.getBoundingClientRect(),
                              })
                            }
                            onBlur={() => setHovered(null)}
                            style={{
                              width: item.widthPx,
                              height: BAR_HEIGHT,
                              backgroundColor: colors.bg,
                              color: colors.text,
                            }}
                            className="flex shrink-0 items-center overflow-hidden rounded-[6px] px-2.5 text-left text-[11px] font-medium transition-opacity duration-100 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                          >
                            {item.widthPx >= 140 && (
                              <span className="truncate">{row.title}</span>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Fixed hover / focus tooltip card (never clipped by scroll container) */}
      {hovered && hovered.row.tooltip && tooltipStyle && (
        <div
          role="tooltip"
          style={tooltipStyle}
          className="surface-raised pointer-events-none p-3.5 text-xs"
        >
          {hovered.row.tooltip.code && (
            <p className="font-heading text-[11px] font-semibold text-accent-text">
              {hovered.row.tooltip.code}
            </p>
          )}
          <p className="mt-0.5 font-heading text-sm font-semibold text-foreground">
            {hovered.row.tooltip.title}
          </p>
          {hovered.row.tooltip.subtitle && (
            <p className="text-[11px] text-muted-foreground">
              {hovered.row.tooltip.subtitle}
            </p>
          )}
          <dl className="mt-2.5 space-y-1 border-t border-border pt-2">
            {hovered.row.tooltip.fields.map((field) => (
              <div
                key={field.label}
                className="flex items-center justify-between gap-3"
              >
                <dt className="text-muted-foreground">{field.label}</dt>
                <dd
                  className={cn(
                    "text-right font-medium text-foreground",
                    field.emphasis && "tabular-nums-inr font-semibold"
                  )}
                >
                  {field.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
});
