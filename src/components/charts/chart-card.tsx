"use client";

import * as React from "react";
import { InfoTip } from "@/components/shared/info-tip";
import { cn } from "@/lib/utils";

/**
 * Flat raised card shell shared by every chart across /home, /events, /tasks, /budget, /vendors.
 * Title + one-line takeaway + mandatory InfoTip.
 */
export function ChartCard({
  title,
  takeaway,
  infoId,
  rightSlot,
  className,
  children,
}: {
  title: string;
  takeaway: string;
  infoId: string;
  rightSlot?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("surface-raised flex flex-col p-5", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h2 className="font-heading text-base font-semibold text-foreground">
              {title}
            </h2>
            <InfoTip id={infoId} />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{takeaway}</p>
        </div>
        {rightSlot}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}

/** Flat opaque tooltip matching light/dark surface tokens (no blur/gradients). */
export const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--surface-raised)",
  border: "1px solid var(--border-color)",
  borderRadius: "12px",
  color: "var(--text)",
  fontSize: "12px",
  boxShadow: "var(--shadow-raised-sm)",
};
