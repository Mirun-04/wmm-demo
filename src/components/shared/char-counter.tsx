"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Live character counter enforcing strict maxLength limits (e.g. 50 or 120 chars). */
export function CharCounter({
  length,
  max,
  className,
}: {
  length: number;
  max: number;
  className?: string;
}) {
  const atLimit = length >= max;
  return (
    <span
      className={cn(
        "tabular-nums text-[10px]",
        atLimit ? "font-semibold text-status-overdue-text" : "text-muted-foreground",
        className
      )}
    >
      {length} / {max}
    </span>
  );
}
